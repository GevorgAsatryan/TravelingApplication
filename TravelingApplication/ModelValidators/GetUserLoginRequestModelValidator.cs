using FluentValidation;
using TravelingApplication.Models;

namespace TravelingApplication.ModelValidators
{
    public class GetUserLoginRequestModelValidator : AbstractValidator<GetUserLoginRequestModel>
    {
        public GetUserLoginRequestModelValidator()
        {
            RuleFor(model => model.Email).NotEmpty();
            RuleFor(model => model.Password).NotEmpty();
        }
    }
}
