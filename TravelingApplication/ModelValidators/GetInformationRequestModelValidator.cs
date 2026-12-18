using FluentValidation;
using TravelingApplication.Models;

namespace TravelingApplication.ModelValidators
{
    public class GetInformationRequestModelValidator : AbstractValidator<GetInformationRequestModel>
    {
        public GetInformationRequestModelValidator()
        {
            RuleFor(model => model.Country).NotEmpty().WithMessage("Country is required.");
        }
    }
}
