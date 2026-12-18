using System.ComponentModel.DataAnnotations;

namespace TravelingApplication.Models
{
    public class GetUserLoginRequestModel
    {
        public string Email { get; set; }

        [DataType(DataType.Password)]
        public string Password { get; set; }
    }
}
